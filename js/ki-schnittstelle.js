/* ORVIA · Schnittstelle für eine spätere ORVIA-KI (v8-544)
   Heute läuft hier keine KI, und nichts verlässt das Gerät. Das Modul legt fest, was eine KI später sehen darf,
   in welcher Form sie antworten muss und welche Handlungen sie vorschlagen kann.
   Grundsätze: nur mit ausdrücklicher Einwilligung, jeder Wert mit Datum und Herkunft, keine Orte, keine Namen, keine Kennungen.
   Vorschläge ändern nie selbst etwas: Der Nutzer bestätigt, und die vorhandenen Wege der App führen aus. */
(function(root){
  'use strict';
  root.ORVIA=root.ORVIA||{};
  var FASSUNG=1,BEREICHE={erholung:['sleep_duration_min','hrv_ms','resting_hr','body_battery','stress_avg','training_readiness'],leistung:['vo2max_running','vo2max_cycling','cycling_ftp','endurance_score'],belastung:['acute_load','load_ratio']};
  /* Erlaubte Vorschläge. Jeder nennt seine Felder mit Prüfung, alles andere wird verworfen. */
  var DATUM=/^\d{4}-\d\d-\d\d$/,ZEIT=/^([01]\d|2[0-3]):[0-5]\d$/;
  function text(n){return function(v){return typeof v==='string'&&v.length>0&&v.length<=n;};}
  var WERKZEUG={
    einheit_verschieben:{einheit:text(120),von:function(v){return DATUM.test(v);},nach:function(v){return DATUM.test(v);}},
    einheit_leichter:{einheit:text(120),datum:function(v){return DATUM.test(v);},anteil:function(v){return typeof v==='number'&&v>=.3&&v<1;}},
    erinnerung_setzen:{einheit:text(120),datum:function(v){return DATUM.test(v);},zeit:function(v){return ZEIT.test(v);}},
    ansicht_oeffnen:{ziel:text(40)}
  };
  /** Antwort einer KI prüfen: {text, belege:[Kennzahl], vorschlaege:[{art, felder, grund}]} → bereinigt oder null */
  function pruefe(a,kontext){
    if(!a||typeof a!=='object'||typeof a.text!=='string'||!a.text.trim()||a.text.length>4000)return null;
    var da={};(kontext&&kontext.werte||[]).forEach(function(w){da[w.id]=1;});
    var V=(Array.isArray(a.vorschlaege)?a.vorschlaege:[]).slice(0,5).map(function(v){var W=v&&Object.prototype.hasOwnProperty.call(WERKZEUG,v.art)?WERKZEUG[v.art]:null,f=v&&v.felder,o={};if(!W||!f||typeof f!=='object')return null;for(var k in W){if(!Object.prototype.hasOwnProperty.call(f,k)||!W[k](f[k]))return null;o[k]=f[k];}return {art:v.art,felder:o,grund:typeof v.grund==='string'?v.grund.slice(0,300):'',bestaetigt:false};}).filter(Boolean);
    return {text:a.text.trim(),belege:(Array.isArray(a.belege)?a.belege:[]).filter(function(b){return typeof b==='string'&&da[b];}).slice(0,12),vorschlaege:V};
  }
  /** Aus Rohquellen den Kontext bauen. q: {heute, kennzahl(id), herkunft(r), einheiten, plan, rennen} */
  function baue(q){
    var W=[];Object.keys(BEREICHE).forEach(function(b){BEREICHE[b].forEach(function(id){var r=null;try{r=q.kennzahl(id);}catch(e){}if(r&&r.value!=null&&isFinite(r.value))W.push({id:id,bereich:b,wert:+r.value,datum:r.metricDate||null,herkunft:q.herkunft(r)||'unbekannt'});});});
    function zahl(v){return v!=null&&isFinite(v)?+v:null;}
    var E=(q.einheiten||[]).slice(0,42).map(function(a){var m=a.summary||{};return {datum:String(a.startedAt||'').slice(0,10),sport:a.sportId||null,minuten:a.durationSeconds?Math.round(a.durationSeconds/60):null,km:zahl(m.distanceKm)!=null?Math.round(m.distanceKm*10)/10:null,puls:zahl(m.averageHeartRate!=null?m.averageHeartRate:m.avgHr)};}).filter(function(a){return DATUM.test(a.datum);});
    var P=(q.plan||[]).map(function(d){return {datum:d.datum,einheiten:(d.einheiten||[]).map(function(u){return {id:String(u.id||''),titel:String(u.titel||'').slice(0,80),sport:u.sport||null,umfang:u.umfang!=null?String(u.umfang).slice(0,40):null,erledigt:!!u.erledigt};})};});
    return {fassung:FASSUNG,stand:q.heute,sprache:'de',werte:W,einheiten:E,plan:P,rennen:q.rennen&&DATUM.test(q.rennen.datum||'')?{datum:q.rennen.datum}:null};
  }
  var S='orvia_ki_einwilligung_';
  function schluessel(){return S+((root.ORVIA.user&&root.ORVIA.user.id)||'lokal');}
  function erlaubt(){try{return JSON.parse(localStorage.getItem(schluessel())||'null')?.fassung===FASSUNG;}catch(e){return false;}}
  function erlaube(an){try{if(an)localStorage.setItem(schluessel(),JSON.stringify({fassung:FASSUNG,am:new Date().toISOString()}));else localStorage.removeItem(schluessel());return true;}catch(e){return false;}}
  root.ORVIA.ki={FASSUNG:FASSUNG,BEREICHE:BEREICHE,werkzeuge:Object.keys(WERKZEUG),pruefe:pruefe,baue:baue,verbunden:false,erlaubt:erlaubt,erlaube:erlaube,
    /** Kontext der angemeldeten Person. Ohne Einwilligung: null. */
    kontext:function(){if(!erlaubt()||typeof root.gmMetric!=='function')return null;var plan=[],r=null;try{plan=root.ORVIA.mitteilungen.planTage();}catch(e){}try{r=root.ORVIA.mitteilungen.rennen&&root.ORVIA.mitteilungen.rennen();}catch(e){}
      return baue({heute:root.todayStr(),kennzahl:root.gmMetric,herkunft:root.ORVIA.kennzahl.herkunft,einheiten:typeof root.listActivitiesUnified==='function'?root.listActivitiesUnified(42):[],plan:plan,rennen:r});}};
})(typeof window!=='undefined'?window:globalThis);
