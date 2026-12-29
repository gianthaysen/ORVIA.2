/* ORVIA · Gewicht, Protein und Flüssigkeit einzeln eintragen (v8-543)
   Ein Feld, ein Wert. Geschrieben wird nur dieser Wert über den vorhandenen Speicher- und Abgleichsweg:
   Gewicht steht im Gewichtsverlauf des Profils. Gibt es am selben Tag schon einen Morgenwert, gewinnt der überall in der App
   (js/profile-model.js, weightSeries). Dann wird genau dieser Wert geändert, sonst wäre der neue Eintrag unsichtbar.
   Es entsteht nie ein Check-in, kein anderes Feld wird berührt. Schlägt das Speichern fehl, bleibt alles beim alten Stand. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  /* ---- reine Rechenteile, einzeln geprüft */
  /* Jede Art kennt nur ihre eigenen Einheiten. „75 g", „75 l" und „7 5" sind kein Gewicht und werden erklärt abgelehnt (js/zahl.js). */
  var LESART={gewicht:{einheiten:{kg:1,kilo:1,kilogramm:1},einheit:'kg',was:'Gewicht',stellen:2,beispiel:'75,7'},protein:{einheiten:{g:1,gramm:1},einheit:'g',was:'Protein',stellen:1,beispiel:'130'},wasser:{einheiten:{l:1,liter:1,ml:.001,milliliter:.001},einheit:'l',was:'Flüssigkeit',stellen:2,beispiel:'2,5'}};
  function pruefe(t,art){return root.ORVIA.zahl.lies(t,LESART[art||'gewicht']);}
  function lies(t,art){var r=pruefe(t,art);return r.ok?r.wert:null;}
  function ort(d,morgen){return morgen&&morgen.weight!=null&&+morgen.weight>0?'morgen':'profil';}
  root.ORVIA.gewicht={lies:lies,pruefe:pruefe,ort:ort};
  if(typeof document==='undefined')return;
  function M(){return ORVIA.profileModel;}
  function de(v,s){return (+v).toLocaleString('de-DE',{minimumFractionDigits:s===1?1:0,maximumFractionDigits:s==null?1:s});}
  function tag(d){return new Date(d+'T12:00').toLocaleDateString('de-DE',{day:'numeric',month:'long',year:d.slice(0,4)===todayStr().slice(0,4)?undefined:'numeric'});}
  /** Alle Messungen, älteste zuerst: {date, kg, source: morning|profile} */
  function reihe(){try{var m=ORVIA.checkinStore&&ORVIA.checkinStore.morningWeightSeries?ORVIA.checkinStore.morningWeightSeries(1100):[];return M().weightSeries(PROFILE&&PROFILE.performance,m).filter(function(e){return e.date<=todayStr();});}catch(e){return [];}}
  function am(d){return reihe().filter(function(e){return e.date===d;})[0]||null;}
  var QUELLE={morning:'Morgen-Check-in',profile:'Von Hand eingetragen'};
  function gesichert(schluessel,pruefe){try{return pruefe(JSON.parse(localStorage.getItem(schluessel)||'null'));}catch(e){return false;}}
  function speichere(kg,d){
    if(!(kg>=30&&kg<=200))throw Error('Gib ein Gewicht zwischen 30 und 200 kg ein.');if(!/^\d{4}-\d\d-\d\d$/.test(d)||d>todayStr())throw Error('Das Datum darf nicht in der Zukunft liegen.');
    kg=Math.round(kg*10)/10;var e=DB[d],mo=e&&e.morning;
    if(ort(d,mo)==='morgen'){var alt=mo.weight;mo.weight=kg;if(save()===false){mo.weight=alt;throw Error('Speichern hat nicht geklappt. Deine Eingabe steht noch hier.');}return 'morgen';}
    var vor=PROFILE.performance,vorKg=PROFILE.weightKg,vorZeit=PROFILE.updatedAt,p=M().normalizePerformance(JSON.parse(JSON.stringify(vor||{})),PROFILE.body),h=p.weightHistory.filter(function(x){return String(x.measuredAt||'').slice(0,10)===d;})[0],id;
    if(h){h.valueKg=kg;h.source='manual';id=h.id;}else{id='w:'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);p.weightHistory.push({id:id,valueKg:kg,measuredAt:d,source:'manual'});p.weightHistory.sort(function(a,b){return String(b.measuredAt||'').localeCompare(String(a.measuredAt||''));});}
    PROFILE.performance=p;if(String(p.weightHistory[0].measuredAt||'').slice(0,10)===d)PROFILE.weightKg=kg;
    try{_profileSave(['body']);}catch(x){}
    if(!gesichert(PROFILE_KEY,function(q){return q.performance.weightHistory.some(function(x){return x.id===id&&x.valueKg===kg;});})){PROFILE.performance=vor;PROFILE.weightKg=vorKg;PROFILE.updatedAt=vorZeit;throw Error('Speichern hat nicht geklappt. Deine Eingabe steht noch hier.');}
    return 'profil';
  }
  /* Protein und Flüssigkeit liegen beim Abend des Tages. Ohne Zeitstempel gilt der Abend-Check-in weiter als offen. */
  function abendwert(k,v,d){var L=LIM[k];if(!(v>=L[0]&&v<=L[1]))throw Error('Gib einen Wert zwischen '+L[0]+' und '+L[1]+' ein.');var e=entry(d),vor=e.eve;e.eve=Object.assign({},vor||{});e.eve[k]=v;if(save()===false){if(vor===undefined)delete e.eve;else e.eve=vor;throw Error('Speichern hat nicht geklappt. Deine Eingabe steht noch hier.');}return 'abend';}
  var ART={
    gewicht:{titel:'Gewicht eintragen',feld:'Gewicht',einheit:'kg',datum:true,da:function(d){var e=am(d);return e?{v:e.kg,t:de(e.kg,1)+' kg, '+QUELLE[e.source]}:null;},sichere:speichere},
    protein:{titel:'Protein eintragen',feld:'Protein heute gesamt',einheit:'g',da:function(d){var v=((DB[d]||{}).eve||{}).prot;return v==null?null:{v:v,t:de(v,0)+' g'};},sichere:function(v,d){return abendwert('prot',Math.round(v),d);}},
    wasser:{titel:'Flüssigkeit eintragen',feld:'Getrunken heute gesamt',einheit:'l',da:function(d){var v=((DB[d]||{}).eve||{}).hydL;return v==null?null:{v:v,t:de(v,2)+' l'};},sichere:function(v,d){return abendwert('hydL',v,d);}}
  };
  var sh=null,laeuft=false,entwurf={};
  function bau(){if(sh)return sh;sh=document.createElement('div');sh.className='sheet';sh.id='wertSheet';sh.setAttribute('role','dialog');var d=document.getElementById('detailSheet');(d&&d.parentNode||document.body).appendChild(sh);return sh;}
  function wer(){return (ORVIA.user&&ORVIA.user.id)||'';}
  function eintragen(k){
    var a=ART[k];if(!a)return false;bau();laeuft=false;var heute=todayStr(),q=entwurf[k]&&entwurf[k].wer===wer()&&entwurf[k].tag===heute?entwurf[k]:null;sh.setAttribute('aria-label',a.titel);
    sh.innerHTML='<div class="grab"></div><div class="sh-head"><div><h3>'+a.titel+'</h3></div></div><form class="wert-form" novalidate><label for="wertFeld">'+a.feld+'</label><div class="wert-zeile"><input id="wertFeld" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" maxlength="12" aria-describedby="wertDa wertFehl"><span>'+a.einheit+'</span></div>'+
      (a.datum?'<label for="wertTag">Datum</label><input id="wertTag" type="date" max="'+heute+'" value="'+(q&&q.d||heute)+'">':'')+'<p id="wertDa" class="wert-da" aria-live="polite"></p><p id="wertFehl" class="wert-fehl" role="alert"></p><div class="sheet-cta"><button type="button" class="sec" data-ab>Abbrechen</button><button type="submit" class="prim">Speichern</button></div></form>';
    var f=sh.querySelector('form'),i=f.querySelector('#wertFeld'),t=f.querySelector('#wertTag'),da=f.querySelector('#wertDa'),fehl=f.querySelector('#wertFehl'),knopf=f.querySelector('.prim');
    function tagDa(){return t?t.value:heute;}
    function stand(){var e=a.da(tagDa());da.textContent=e?(t&&tagDa()!==heute?'Am '+tag(tagDa()):'Für heute')+' steht schon '+e.t+'. Speichern ersetzt diesen Wert.':'';if(!i.value&&e&&!t)i.value=String(e.v).replace('.',',');}
    if(q)i.value=q.v;stand();
    i.oninput=function(){fehl.textContent='';i.removeAttribute('aria-invalid');entwurf[k]={wer:wer(),tag:heute,v:i.value,d:tagDa()};};if(t)t.onchange=stand;
    f.querySelector('[data-ab]').onclick=function(){delete entwurf[k];gmCloseSheets();};
    f.onsubmit=function(e){e.preventDefault();if(laeuft)return;var r=pruefe(i.value,k),v=r.wert;if(!r.ok){fehl.textContent=r.text;i.setAttribute('aria-invalid','true');i.focus();return;}
      laeuft=true;knopf.disabled=true;try{a.sichere(v,tagDa());}catch(x){fehl.textContent=x.message;laeuft=false;knopf.disabled=false;knopf.textContent='Erneut versuchen';i.focus();return;}
      delete entwurf[k];try{if(document.activeElement)document.activeElement.blur();}catch(_){}gmCloseSheets();try{window.dispatchEvent(new CustomEvent('orvia:eingetragen',{detail:{art:k}}));}catch(_){}
      try{if(typeof renderDay==='function')renderDay();}catch(_){}if(typeof toast==='function')toast({gewicht:'Gewicht gespeichert',protein:'Protein gespeichert',wasser:'Flüssigkeit gespeichert'}[k]);};
    gmOpenSheet('wertSheet');setTimeout(function(){try{i.focus();i.select();}catch(_){}},260);return true;
  }
  /** Alle Messungen als Liste, neueste zuerst */
  function verlauf(){
    bau();var R=reihe().slice().reverse(),J='';sh.setAttribute('aria-label','Gewichtsverlauf');
    sh.innerHTML='<div class="grab"></div><div class="sh-head"><div><h3>Gewichtsverlauf</h3></div></div>'+(R.length?'<div class="wert-liste" role="list">'+R.slice(0,400).map(function(e,i){var v=R[i+1],d=v?Math.round((e.kg-v.kg)*10)/10:null,j=e.date.slice(0,4),k=j!==J?'<h4>'+j+'</h4>':'';J=j;return k+'<div role="listitem"><span>'+new Date(e.date+'T12:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'long'})+'<small>'+QUELLE[e.source]+'</small></span><b>'+de(e.kg,1)+'<small>kg</small></b><em>'+(d==null?'':(d>0?'+':d<0?'−':'±')+de(Math.abs(d),1))+'</em></div>';}).join('')+'</div>':'<p class="wert-da">Noch kein Gewicht erfasst.</p>')+
      '<div class="sheet-cta"><button type="button" class="sec" data-ab>Schließen</button><button type="button" class="prim" data-neu>Gewicht eintragen</button></div>';
    sh.querySelector('[data-ab]').onclick=function(){gmCloseSheets();};sh.querySelector('[data-neu]').onclick=function(){eintragen('gewicht');};gmOpenSheet('wertSheet');return true;
  }
  root.addEventListener('orvia:konto',function(){entwurf={};if(sh&&sh.classList.contains('on'))gmCloseSheets();});
  var G=root.ORVIA.gewicht;G.reihe=reihe;G.am=am;G.speichere=speichere;G.quelle=QUELLE;G.eintragen=eintragen;G.verlauf=verlauf;root.openGewicht=function(){return eintragen('gewicht');};
})(typeof window!=='undefined'?window:globalThis);
