/* ORVIA · Energie, Nährstoffe und Flüssigkeit eines Tages (v8-545)
   Eine Tagesbilanz mit einzelnen Einträgen. Die Tagessumme für Protein und Flüssigkeit steht weiterhin dort, wo alle Auswertungen,
   der Abend-Check-in und ältere Fassungen sie lesen (DB[tag].eve.prot in g, eve.hydL in l). Daneben liegt ein Protokoll (DB[tag].nahrung),
   das nur erklärt, wie die Summe entstand. Vorrangregel: Weichen beide voneinander ab, gilt die Summe, und das Protokoll übernimmt sie
   beim nächsten Schreiben als „Stand" ohne erfundene Uhrzeit. Energie, Kohlenhydrate und Fett haben keine Altwerte, ihre Summe liegt im Protokoll.
   Ziele werden nur gelesen (js/nutrition.js). Es entsteht nie ein Check-in. */
(function(root){
  'use strict';
  var O=root.ORVIA=root.ORVIA||{};
  /* f: Rechenfaktor zur kleinsten Einheit. Gerechnet wird immer in ganzen kleinsten Einheiten (ml, g, kcal). */
  var ART={
    energie:{t:'Energie',e:'kcal',f:1,max:12000,eins:6000,schnell:[]},
    protein:{t:'Protein',e:'g',f:1,max:400,eins:200,feld:'prot',schnell:[25,40]},
    kh:{t:'Kohlenhydrate',e:'g',f:1,max:1500,eins:500,schnell:[]},
    fett:{t:'Fett',e:'g',f:1,max:500,eins:250,schnell:[]},
    wasser:{t:'Flüssigkeit',e:'l',f:1000,max:12000,eins:5000,feld:'hydL',schnell:[250,500]}
  };
  function obj(x){return !!x&&typeof x==='object'&&!Array.isArray(x);}
  function ganz(v){return Math.round(+v);}
  /* ---- reine Rechenteile, einzeln geprüft (tools/ernaehrung.test.mjs) */
  /** Protokoll einer Art der Reihe nach anwenden. Summe in kleinster Einheit oder null */
  function rechne(j,a){
    var s=null;(j||[]).filter(function(x){return x&&x.a===a&&!x.weg;}).sort(function(p,q){return (p.c||0)-(q.c||0)||(String(p.id)<String(q.id)?-1:1);}).forEach(function(x){s=x.k==='stand'?x.m:(s||0)+x.m;});return s;
  }
  function altwert(tag,a){var A=ART[a],v=A.feld&&obj(tag)&&obj(tag.eve)?tag.eve[A.feld]:null;return v==null||v===''||!isFinite(v)?null:ganz(v*A.f);}
  /** Gültige Tagessumme: {summe, alt: Summe ohne Protokoll, fremd: Summe wurde an anderer Stelle geändert} */
  function summe(tag,a){
    var j=obj(tag)&&obj(tag.nahrung)&&tag.nahrung.j||[],p=rechne(j,a);if(!ART[a].feld)return {summe:p,alt:false,fremd:false};
    var s=altwert(tag,a),hat=j.some(function(x){return x.a===a&&!x.weg;});return {summe:s,alt:s!=null&&!hat,fremd:hat&&s!==p};
  }
  function kopie(x){return x===undefined?undefined:JSON.parse(JSON.stringify(x));}
  /* Vor dem Schreiben: bestehende oder fremd geänderte Summe genau einmal als Stand übernehmen */
  function boden(tag,a,c){
    var s=summe(tag,a),N=tag.nahrung;if(s.alt||s.fremd){if(s.summe==null){N.j.forEach(function(x){if(x.a===a)x.weg=1;});}else N.j.push({id:'s:'+a+':'+s.summe+':'+(N.j.filter(function(x){return x.a===a;}).length),a:a,k:'stand',m:s.summe,z:null,q:s.alt?'bisher':'fremd',c:c-1});}
  }
  function setzeSumme(tag,a){var A=ART[a];if(!A.feld)return;var p=rechne(tag.nahrung.j,a);if(p==null){if(obj(tag.eve))delete tag.eve[A.feld];if(obj(tag.eve)&&!Object.keys(tag.eve).length)delete tag.eve;}else{tag.eve=obj(tag.eve)?tag.eve:{};tag.eve[A.feld]=p/A.f;}}
  /** Eintrag anwenden. e: {id, a, k:'plus'|'stand', m, z:'JJJJ-MM-TTThh:mm'|null, q, c: Zeitzahl}. Gleiche Kennung zählt nur einmal. → neuer Tag */
  function trage(tag,e){
    var t=kopie(tag)||{},A=ART[e.a];if(!A||!(e.m>=0)||e.m!==ganz(e.m))throw Error('Diese Menge ist nicht lesbar.');
    t.nahrung=obj(t.nahrung)?t.nahrung:{v:1,j:[]};t.nahrung.j=Array.isArray(t.nahrung.j)?t.nahrung.j:[];if(t.nahrung.j.some(function(x){return x.id===e.id;}))return t;
    boden(t,e.a,e.c);t.nahrung.j.push({id:e.id,a:e.a,k:e.k,m:e.m,z:e.z||null,q:e.q||'hand',c:e.c});
    if(rechne(t.nahrung.j,e.a)>A.max)throw Error('Damit läge die Tagessumme über '+text(e.a,A.max)+' '+A.e+'. Prüfe die Menge.');
    t.nahrung.ts=e.c;setzeSumme(t,e.a);return t;
  }
  /** Einzelnen Eintrag zurücknehmen oder wiederherstellen. Spätere Einträge bleiben erhalten. */
  function nimm(tag,id,weg,c){
    var t=kopie(tag),x=t&&t.nahrung&&t.nahrung.j&&t.nahrung.j.filter(function(q){return q.id===id;})[0];if(!x)throw Error('Dieser Eintrag ist nicht mehr da.');
    boden(t,x.a,c);if(weg)x.weg=1;else delete x.weg;x.u=c;t.nahrung.ts=c;setzeSumme(t,x.a);return t;
  }
  function aendere(tag,id,m,c){var t=kopie(tag),x=t&&t.nahrung&&t.nahrung.j&&t.nahrung.j.filter(function(q){return q.id===id;})[0];if(!x||x.weg)throw Error('Dieser Eintrag ist nicht mehr da.');if(!(m>=0)||m!==ganz(m))throw Error('Diese Menge ist nicht lesbar.');boden(t,x.a,c);x.m=m;x.u=c;if(rechne(t.nahrung.j,x.a)>ART[x.a].max)throw Error('Damit läge die Tagessumme zu hoch.');t.nahrung.ts=c;setzeSumme(t,x.a);return t;}
  /** Zwei Geräte: Einträge beider Seiten bleiben, gleiche Kennung einmal. Stimmten beide Summen mit ihrem Protokoll überein, wird neu gerechnet. l, r: Tage, aus: bisheriges Ergebnis */
  function mische(l,r,aus){
    var a=obj(l&&l.nahrung)&&l.nahrung.j||[],b=obj(r&&r.nahrung)&&r.nahrung.j||[];if(!a.length&&!b.length)return aus;
    /* übernommener Altwert beider Geräte: der frühere Zeitpunkt gilt, spätere Mengen zählen dazu */
    var M={};a.concat(b).forEach(function(x){var y=M[x.id];M[x.id]=!y?kopie(x):(x.u||0)>(y.u||0)||(x.u||0)===(y.u||0)&&x.weg?kopie(x):y;if(y)M[x.id].c=Math.min(x.c||0,y.c||0);});
    aus.nahrung={v:1,ts:Math.max(l.nahrung&&l.nahrung.ts||0,r.nahrung&&r.nahrung.ts||0),j:Object.keys(M).sort().map(function(k){return M[k];})};
    Object.keys(ART).forEach(function(k){if(!ART[k].feld)return;var sl=summe(l,k),sr=summe(r,k),hl=a.some(function(x){return x.a===k;}),hr=b.some(function(x){return x.a===k;});if(!hl&&!hr)return;
      if((hl?!sl.fremd:sl.summe==null)&&(hr?!sr.fremd:sr.summe==null))setzeSumme(aus,k);});
    return aus;
  }
  function text(a,m,ohneNull){if(m==null)return '–';var A=ART[a],v=m/A.f;return v.toLocaleString('de-DE',A.f>1?{minimumFractionDigits:2,maximumFractionDigits:2}:{maximumFractionDigits:0});}
  function menge(a,m){return a==='wasser'&&m<1000?m.toLocaleString('de-DE')+' ml':text(a,m)+' '+ART[a].e;}
  /** Freie Eingabe → kleinste Einheit. einheit: gewählte Einheit ('ml','l','g','kcal'). Genannte Einheiten gehen vor. */
  function lies(t,a,einheit){
    var A=ART[a],E=a==='wasser'?{l:1000,liter:1000,ml:1,milliliter:1,cl:10}:a==='energie'?{kcal:1,kalorien:1}:{g:1,gramm:1},s=String(t==null?'':t).trim(),hat=/[a-zµ]/i.test(s),f=a==='wasser'?(einheit==='l'?1000:1):1;
    var r=O.zahl.lies(s,{einheiten:E,einheit:hat?A.e:'',was:A.t,stellen:6,beispiel:a==='wasser'?'250 ml':'25'});if(!r.ok)return r;
    var m=ganz(hat?r.wert:r.wert*f);
    if(a==='wasser'&&!hat&&einheit==='l'&&r.wert>=20)return {ok:false,grund:'einheit',text:'Meinst du '+r.wert.toLocaleString('de-DE')+' ml? Schreib die Einheit dazu oder wähle ml.'};
    if(a==='wasser'&&!hat&&einheit==='ml'&&r.wert>0&&r.wert<10)return {ok:false,grund:'einheit',text:'Meinst du '+r.wert.toLocaleString('de-DE')+' l? Schreib die Einheit dazu oder wähle l.'};
    if(m<0)return {ok:false,grund:'bereich',text:'Gib eine Menge ab 0 ein.'};return {ok:true,wert:m};
  }
  O.ernaehrung={ART:ART,rechne:rechne,summe:summe,trage:trage,nimm:nimm,aendere:aendere,mische:mische,text:text,menge:menge,lies:lies};
  if(typeof module!=='undefined'&&module.exports)module.exports=O.ernaehrung;
  if(typeof document==='undefined')return;
  /* ---------------------------------------------------------------- Lesen */
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function plus(d,n){var x=new Date(d+'T12:00');x.setDate(x.getDate()+n);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');}
  function wtag(d){var t=todayStr();return d===t?'heute':d===plus(t,-1)?'gestern':new Date(d+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'short'});}
  var QU={hand:'Von Hand',bisher:'Bisherige Tagessumme',fremd:'An anderer Stelle geändert',schnell:'Von Hand'};
  function jetzt(){var d=typeof orviaNowMs==='function'?new Date(orviaNowMs()):new Date();return d;}
  function ziele(){var t=null;try{t=nutToday();}catch(e){}var w=null;try{w=+PROFILE.nutrition.waterTargetMl||null;}catch(e){}return {energie:t?ganz(t.kcal):null,protein:t?ganz(t.protein):null,kh:t?ganz(t.carbs):null,fett:t?ganz(t.fat):null,wasser:w};}
  /** Alles zu einer Art an einem Tag. Ziele gelten nur für heute. */
  function stand(d,a,Z){
    var s=summe(DB[d],a),j=(DB[d]&&DB[d].nahrung&&DB[d].nahrung.j||[]).filter(function(x){return x.a===a&&!x.weg;}).sort(function(p,q){return (q.c||0)-(p.c||0);}),z=d===todayStr()?(Z||ziele())[a]:null,l=j[0]||null;
    return {tag:d,art:a,summe:s.summe,alt:s.alt,fremd:s.fremd,ziel:z,rest:z!=null&&s.summe!=null&&s.summe<z?z-s.summe:null,ueber:z!=null&&s.summe!=null&&s.summe>z?s.summe-z:null,letzter:s.alt||s.fremd||!l?null:l,eintraege:j};
  }
  function letzterText(s){
    if(s.summe==null)return s.tag===todayStr()?'Heute noch kein Eintrag':'Kein Eintrag';if(s.alt)return 'Bisherige Tagessumme · Uhrzeit nicht erfasst';if(s.fremd)return 'Tagessumme aus dem Abend-Check-in · Uhrzeit nicht erfasst';
    var l=s.letzter;if(!l)return '';var u=l.z?l.z.slice(11,16)+' Uhr':'';return l.k==='stand'?[l.q==='bisher'?'Bisherige Tagessumme':'Tagessumme korrigiert',u].filter(Boolean).join(' · '):'Zuletzt '+[menge(s.art,l.m),u,QU[l.q]||'Von Hand'].filter(Boolean).join(' · ');
  }
  function restText(s){return s.ziel==null?'':s.summe==null?'Tagesziel '+text(s.art,s.ziel)+' '+ART[s.art].e:s.rest!=null?'Noch '+text(s.art,s.rest)+' '+ART[s.art].e+' bis zum Tagesziel':s.ueber?text(s.art,s.ueber)+' '+ART[s.art].e+' über dem Tagesziel':'Tagesziel erreicht';}
  /** Tageswerte der letzten n Tage. Tage ohne Eintrag bleiben null, eine eingetragene Null bleibt 0. */
  function reihe(a,n){var o=[],t=todayStr();for(var i=n-1;i>=0;i--){var d=plus(t,-i);o.push({tag:d,v:summe(DB[d],a).summe});}return o;}
  function kurz(d){var Z=ziele(),L=['protein','wasser'].map(function(a){var s=stand(d,a,Z);return s.summe!=null?text(a,s.summe)+' '+ART[a].e+(a==='protein'?' Protein':''):null;}).filter(Boolean);return L.length?L.join(' · '):'Heute noch kein Eintrag';}
  /* ---------------------------------------------------------------- Schreiben. Erst nach dem Zurücklesen gilt etwas als gespeichert. */
  function schreibe(d,neu){var hat=Object.prototype.hasOwnProperty.call(DB,d),alt=DB[d];DB[d]=neu;var gut=save()!==false;if(gut)try{var r=JSON.parse(localStorage.getItem(KEY)||'{}')[d]||{};gut=JSON.stringify(r.nahrung||null)===JSON.stringify(neu.nahrung||null);}catch(e){gut=false;}if(!gut){if(hat)DB[d]=alt;else delete DB[d];throw Error('Speichern hat nicht geklappt. Deine Eingabe steht noch hier.');}melde();}
  var meldet=0;function melde(){clearTimeout(meldet);meldet=setTimeout(function(){try{if(!(O.formular&&O.formular.offen)&&typeof renderEve==='function')renderEve();}catch(e){}try{root.dispatchEvent(new CustomEvent('orvia:eingetragen',{detail:{art:'ernaehrung'}}));}catch(e){}try{if(!document.getElementById('tab-heute').classList.contains('hide'))renderModules();}catch(e){}},30);}
  function tagDaten(d){var e=DB[d];return obj(e)?e:{date:d};}
  function kennung(){return 'n:'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
  /** Menge hinzufügen. o: {tag, zeit 'hh:mm', id, q} */
  function dazu(a,m,o){o=o||{};var n=jetzt(),d=o.tag||todayStr();if(d>todayStr())throw Error('Das Datum darf nicht in der Zukunft liegen.');if(!(m>0))throw Error('Gib eine Menge über 0 ein.');if(m>ART[a].eins)throw Error('Das ist viel auf einmal: '+menge(a,m)+'. Prüfe Menge und Einheit.');
    var z=o.zeit||String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0'),id=o.id||kennung();schreibe(d,trage(tagDaten(d),{id:id,a:a,k:'plus',m:m,z:d+'T'+z,q:o.q||'hand',c:Date.now()}));return id;}
  /** Tagessumme ersetzen. erwartet: Summe, die beim Öffnen zu sehen war. Hat sie sich geändert, wird nichts überschrieben. */
  function korrigiere(a,m,o){o=o||{};var d=o.tag||todayStr(),s=summe(DB[d],a).summe;if(d>todayStr())throw Error('Das Datum darf nicht in der Zukunft liegen.');if('erwartet' in o&&o.erwartet!==s){var e=Error('Der Tagesstand ist inzwischen '+(s==null?'leer':text(a,s)+' '+ART[a].e)+'. Prüfe deine Eingabe noch einmal.');e.konflikt=true;e.jetzt=s;throw e;}
    var n=jetzt();schreibe(d,trage(tagDaten(d),{id:o.id||kennung(),a:a,k:'stand',m:m,z:d===todayStr()?d+'T'+String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0'):null,q:'hand',c:Date.now()}));}
  function entferne(d,id){schreibe(d,nimm(tagDaten(d),id,true,Date.now()));}
  function stelleHer(d,id){schreibe(d,nimm(tagDaten(d),id,false,Date.now()));}
  /* ---------------------------------------------------------------- Karten */
  var sh=null,laeuft=false,entwurf={};
  function wer(){return (O.user&&O.user.id)||'';}
  function blatt(){var ra=document.querySelector('.hm-rueck.oben');if(ra)ra.remove();if(sh)return sh;sh=document.createElement('div');sh.className='sheet';sh.id='nahrungSheet';sh.setAttribute('role','dialog');var d=document.getElementById('detailSheet');(d&&d.parentNode||document.body).appendChild(sh);return sh;}
  function rueck(t,f){var a=document.querySelector('.hm-rueck');if(a)a.remove();a=document.createElement('div');a.className='hm-rueck oben';a.setAttribute('role','status');a.innerHTML='<span>'+esc(t)+'</span><button type="button">Rückgängig</button>';a.querySelector('button').onclick=function(){a.remove();try{f();}catch(e){try{toast(e.message);}catch(_){}}};document.body.appendChild(a);setTimeout(function(){a.remove();},8000);}
  function gleich(a,m){try{var id=dazu(a,m,{q:'schnell'}),d=todayStr();rueck(menge(a,m)+' hinzugefügt',function(){entferne(d,id);});try{O.nativ&&O.nativ.haptik('wahl');}catch(_){}return true;}catch(e){try{toast(e.message);}catch(_){}return false;}}
  /** Formular. modus: 'plus' Menge hinzufügen, 'stand' Tagessumme korrigieren */
  function eintragen(a,modus,o){
    o=o||{};modus=modus||'plus';var A=ART[a];if(!A)return false;blatt();laeuft=false;var heute=todayStr(),d0=o.tag||heute,st=modus==='stand',kn=kennung(),erwartet=summe(DB[d0],a).summe,ek=a+modus,q=entwurf[ek]&&entwurf[ek].wer===wer()&&entwurf[ek].tag===heute?entwurf[ek]:null,ei=a==='wasser'?(q&&q.e||(st?'l':'ml')):A.e,n=jetzt(),uhr=String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0');
    var titel=st?A.t+': Tagessumme korrigieren':A.t+' hinzufügen';sh.setAttribute('aria-label',titel);
    sh.innerHTML='<div class="grab"></div><div class="sh-head"><div><h3>'+titel+'</h3></div></div><form class="wert-form" novalidate><label for="nfFeld">'+(st?'Neue Tagessumme':'Menge')+'</label><div class="wert-zeile"><input id="nfFeld" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" maxlength="14" aria-describedby="nfDa nfFehl">'+(a==='wasser'?'<span class="nf-ein" role="group" aria-label="Einheit"><button type="button" data-e="ml">ml</button><button type="button" data-e="l">l</button></span>':'<span>'+A.e+'</span>')+'</div>'+
      '<div class="nf-zeit"><label>Datum<input id="nfTag" type="date" max="'+heute+'" value="'+(q&&q.d||d0)+'"></label>'+(st?'':'<label>Uhrzeit<input id="nfUhr" type="time" value="'+(q&&q.u||uhr)+'"></label>')+'</div><p id="nfDa" class="wert-da" aria-live="polite"></p><p id="nfFehl" class="wert-fehl" role="alert"></p><div class="sheet-cta"><button type="button" class="sec" data-ab>Abbrechen</button><button type="submit" class="prim">'+(st?'Summe ersetzen':'Hinzufügen')+'</button></div></form>';
    var f=sh.querySelector('form'),i=f.querySelector('#nfFeld'),t=f.querySelector('#nfTag'),u=f.querySelector('#nfUhr'),da=f.querySelector('#nfDa'),fehl=f.querySelector('#nfFehl'),kopf=f.querySelector('.prim');if(q)i.value=q.v;
    function zeige(){f.querySelectorAll('[data-e]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.e===ei));});var s=summe(DB[t.value]||{},a).summe,r=i.value.trim()?lies(i.value,a,ei):null,w=t.value===heute?'heute':'am '+wtag(t.value),alt=s==null?(t.value===heute?'Heute':'An diesem Tag')+' ist noch nichts eingetragen.':'Bisher '+w+': '+text(a,s)+' '+A.e+'.';
      da.textContent=r&&r.ok?alt+' Neu: '+text(a,st?r.wert:(s||0)+r.wert)+' '+A.e+'.':alt;}
    function merke(){entwurf[ek]={wer:wer(),tag:heute,v:i.value,d:t.value,u:u&&u.value,e:ei};}
    i.oninput=function(){fehl.textContent='';i.removeAttribute('aria-invalid');merke();zeige();};t.onchange=function(){erwartet=summe(DB[t.value]||{},a).summe;merke();zeige();};if(u)u.onchange=merke;
    f.querySelectorAll('[data-e]').forEach(function(b){b.onclick=function(){ei=b.dataset.e;fehl.textContent='';merke();zeige();i.focus();};});
    f.querySelector('[data-ab]').onclick=function(){delete entwurf[ek];gmCloseSheets();};zeige();
    f.onsubmit=function(e){e.preventDefault();if(laeuft)return;var r=lies(i.value,a,ei);if(!r.ok){fehl.textContent=r.text;i.setAttribute('aria-invalid','true');i.focus();return;}
      if(!t.value||t.value>heute){fehl.textContent='Wähle ein Datum bis heute.';return;}laeuft=true;kopf.disabled=true;var d=t.value;
      try{if(st)korrigiere(a,r.wert,{tag:d,id:kn,erwartet:erwartet});else dazu(a,r.wert,{tag:d,zeit:u.value||uhr,id:kn});}
      catch(x){fehl.textContent=x.message;laeuft=false;kopf.disabled=false;kopf.textContent=x.konflikt?'Neu prüfen und ersetzen':'Erneut versuchen';if(x.konflikt){erwartet=x.jetzt;zeige();}i.focus();return;}
      delete entwurf[ek];try{document.activeElement&&document.activeElement.blur();}catch(_){}gmCloseSheets();rueck(st?'Tagessumme geändert':menge(a,r.wert)+' hinzugefügt',function(){entferne(d,kn);});};
    gmOpenSheet('nahrungSheet');setTimeout(function(){try{i.focus();}catch(_){}},260);return true;
  }
  /** Einträge und Verlauf einer Art. Dient auch als Übersicht, wenn das Haus nicht verfügbar ist. */
  function verlauf(a){
    var A=ART[a];if(!A)return false;blatt();var Z=ziele(),heute=todayStr(),s=stand(heute,a,Z),T=[];for(var i=0;i<92;i++){var d=plus(heute,-i),x=stand(d,a,Z);if(x.summe!=null)T.push(x);}sh.setAttribute('aria-label',A.t+', Verlauf');
    sh.innerHTML='<div class="grab"></div><div class="sh-head"><div><h3>'+A.t+'</h3></div></div><p class="nf-gross"><strong>'+text(a,s.summe)+'</strong> '+A.e+(s.ziel!=null&&s.summe!=null?' <span>von '+text(a,s.ziel)+' '+A.e+' heute</span>':' <span>heute</span>')+'</p><p class="wert-da">'+esc([letzterText(s),restText(s)].filter(Boolean).join('. '))+'</p>'+
      (T.length?'<div class="wert-liste" role="list">'+T.map(function(x){return '<h4>'+esc(x.tag===heute?'Heute':x.tag===plus(heute,-1)?'Gestern':new Date(x.tag+'T12:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'long'}))+' · '+text(a,x.summe)+' '+A.e+'</h4>'+
        (x.alt||x.fremd?'<div role="listitem"><span>Tagessumme<small>'+(x.alt?'Früher eingetragen, ohne Uhrzeit':'Aus dem Abend-Check-in, ohne Uhrzeit')+'</small></span><b>'+text(a,x.summe)+'<small>'+A.e+'</small></b><em></em></div>':
        x.eintraege.map(function(e){return '<div role="listitem"><span>'+(e.k==='stand'?(e.q==='bisher'?'Bisherige Tagessumme':'Tagessumme gesetzt'):menge(a,e.m))+'<small>'+esc([e.z?e.z.slice(11,16)+' Uhr':'Uhrzeit nicht erfasst',e.k==='stand'&&e.q!=='bisher'?'Korrektur':''].filter(Boolean).join(' · '))+'</small></span><b>'+(e.k==='stand'?text(a,e.m)+'<small>'+A.e+'</small>':'')+'</b><button type="button" class="nf-weg" data-weg="'+esc(e.id)+'" data-tag="'+x.tag+'" aria-label="'+esc((e.k==='stand'?'Tagessumme ':'')+menge(a,e.m))+' entfernen">Entfernen</button></div>';}).join(''));}).join('')+'</div>':'<p class="wert-da">In den letzten drei Monaten ist nichts eingetragen.</p>')+
      '<div class="sheet-cta"><button type="button" class="sec" data-stand>Summe korrigieren</button><button type="button" class="prim" data-neu>Menge hinzufügen</button></div>';
    sh.querySelector('[data-stand]').onclick=function(){eintragen(a,'stand');};sh.querySelector('[data-neu]').onclick=function(){eintragen(a,'plus');};
    sh.querySelectorAll('.nf-weg').forEach(function(b){b.onclick=function(){var d=b.dataset.tag,id=b.dataset.weg;try{entferne(d,id);}catch(e){try{toast(e.message);}catch(_){}return;}verlauf(a);rueck('Eintrag entfernt',function(){stelleHer(d,id);if(sh.classList.contains('on'))verlauf(a);});};});
    gmOpenSheet('nahrungSheet');return true;
  }
  /** Übersicht aller Werte als Karte, wenn das Haus nicht verfügbar ist */
  function uebersicht(){
    blatt();var Z=ziele(),d=todayStr();sh.setAttribute('aria-label','Energie und Ernährung');
    sh.innerHTML='<div class="grab"></div><div class="sh-head"><div><h3>Energie und Ernährung</h3></div></div><div class="nf-zeilen">'+Object.keys(ART).map(function(a){var s=stand(d,a,Z);return '<button type="button" data-a="'+a+'"><span>'+ART[a].t+'</span>'+wertHtml(s)+'</button>';}).join('')+'</div><div class="sheet-cta"><button type="button" class="sec" data-z>Ziele anpassen</button><button type="button" class="prim" data-w>Wasser hinzufügen</button></div>';
    sh.querySelectorAll('[data-a]').forEach(function(b){b.onclick=function(){verlauf(b.dataset.a);};});sh.querySelector('[data-z]').onclick=zieleAnpassen;sh.querySelector('[data-w]').onclick=function(){eintragen('wasser','plus');};gmOpenSheet('nahrungSheet');return true;
  }
  function wertHtml(s){var e=ART[s.art].e;return s.summe!=null?'<b>'+text(s.art,s.summe)+' '+e+(s.ziel!=null?'<small>von '+text(s.art,s.ziel)+' '+e+'</small>':'')+'</b>':'<b class="leer">Noch kein Eintrag'+(s.ziel!=null?'<small>Tagesziel '+text(s.art,s.ziel)+' '+e+'</small>':'')+'</b>';}
  /* Ziele: Energie und Nährstoffe rechnet ORVIA aus dem Profil. Für Flüssigkeit gibt es keinen berechneten Wert, nur ein eigenes Ziel. */
  function zieleAnpassen(){
    blatt();var Z=ziele();sh.setAttribute('aria-label','Ziele anpassen');
    sh.innerHTML='<div class="grab"></div><div class="sh-head"><div><h3>Ziele anpassen</h3></div></div><form class="wert-form" novalidate><label for="nfZiel">Eigenes Tagesziel für Flüssigkeit</label><div class="wert-zeile"><input id="nfZiel" type="text" inputmode="decimal" autocomplete="off" maxlength="8" value="'+(Z.wasser?(Z.wasser/1000).toLocaleString('de-DE'):'')+'" placeholder="kein Ziel"><span>l</span></div><p class="wert-da">ORVIA berechnet dafür nichts. Leer lassen heißt: kein Ziel.</p><p class="wert-fehl" role="alert"></p><button type="button" class="nf-link" data-mak>Energie, Protein und Trainingsziel im Profil ändern</button><div class="sheet-cta"><button type="button" class="sec" data-ab>Abbrechen</button><button type="submit" class="prim">Speichern</button></div></form>';
    var f=sh.querySelector('form'),i=f.querySelector('#nfZiel');f.querySelector('[data-ab]').onclick=function(){gmCloseSheets();};f.querySelector('[data-mak]').onclick=function(){gmCloseSheets();openNutritionEditor();};
    f.onsubmit=function(e){e.preventDefault();var m=null;if(i.value.trim()){var r=lies(i.value,'wasser','l');if(!r.ok||r.wert<500||r.wert>8000){f.querySelector('.wert-fehl').textContent=r.ok?'Gib ein Ziel zwischen 0,5 und 8 l ein.':r.text;return;}m=r.wert;}
      try{if(!PROFILE&&typeof ensureProfile==='function')ensureProfile();var vor=PROFILE.nutrition;PROFILE.nutrition=Object.assign({},vor||{});if(m)PROFILE.nutrition.waterTargetMl=m;else delete PROFILE.nutrition.waterTargetMl;saveProfile();}catch(x){f.querySelector('.wert-fehl').textContent='Speichern hat nicht geklappt.';return;}gmCloseSheets();melde();};
    gmOpenSheet('nahrungSheet');return true;
  }
  /** Inhalt der Karte auf Heute */
  function karte(d){var Z=ziele();return '<div class="nk">'+['energie','protein','kh','fett','wasser'].map(function(a){var s=stand(d,a,Z),p=s.summe!=null&&s.ziel?Math.min(100,s.summe/s.ziel*100):0;return '<button type="button" class="nk-z" data-weg="'+(a==='energie'?'energie-essen':a)+'"><span>'+ART[a].t+'</span>'+wertHtml(s)+(s.ziel?'<i class="nk-b"><i style="width:'+p.toFixed(0)+'%"></i></i>':'')+'</button>';}).join('')+'<div class="nk-los"><button type="button" class="hm-detail" data-weg="wasser-neu">Wasser hinzufügen</button><button type="button" class="hm-detail" data-weg="protein-neu">Protein hinzufügen</button></div></div>';}
  root.addEventListener('orvia:konto',function(){entwurf={};if(sh&&sh.classList.contains('on'))gmCloseSheets();});
  Object.assign(O.ernaehrung,{stand:stand,reihe:reihe,ziele:ziele,kurz:kurz,karte:karte,dazu:dazu,korrigiere:korrigiere,entferne:entferne,stelleHer:stelleHer,schnell:gleich,eintragen:eintragen,verlauf:verlauf,uebersicht:uebersicht,zieleAnpassen:zieleAnpassen,letzterText:letzterText,restText:restText});
  root.gmOpenNutritionSheet=uebersicht;
})(typeof window!=='undefined'?window:globalThis);
