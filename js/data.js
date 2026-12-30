/* ============================================================
   DATA LAYER — Speicher, Schema-Version, Migration, Import/Export
   Schema v4 (flach, abwärtskompatibel zu v2/v3):
     DB = { _v:4, "YYYY-MM-DD":{morning,eve,sessions,routines,subs,hsr?},
            _stack:[], _hmTargetMin:110, _lastBackup:ts }
   Regeln: kein stiller Datenverlust — korrupte Daten werden gerettet,
   Speicherfehler sichtbar gemacht, Imports gemergt statt überschrieben.
   ============================================================ */
const KEY='gian_checkins_v2';
const SCHEMA_V=4;
const META_KEYS=['_v','_stack','_hmTargetMin','_lastBackup'];
let saveBlocked=false;   // true solange korrupter Altbestand ungeklärt ist
let saveFailed=false;    // true wenn letzter setItem fehlschlug (Quota/Private Mode)

function isDay(k){return /^\d{4}-\d{2}-\d{2}$/.test(k);}
/* Zeitquelle: ORVIA.clock (injizierbar für Tests, P0); ohne Clock exakt Date.now(). */
function orviaNowMs(){try{if(typeof window!=='undefined'&&window.ORVIA&&window.ORVIA.clock)return window.ORVIA.clock.now();}catch(e){}return Date.now();}
function todayStr(d){d=d||new Date(orviaNowMs());return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
function dkey(off){const d=new Date(orviaNowMs());d.setDate(d.getDate()+off);return todayStr(d);}

/* ---- Laden mit Korrupt-Rettung ---- */
function load(){
  let raw=null;
  try{raw=localStorage.getItem(KEY);}catch(e){return {_v:SCHEMA_V};}
  if(raw==null)return {_v:SCHEMA_V};
  try{
    const d=JSON.parse(raw);
    if(typeof d!=='object'||d===null||Array.isArray(d))throw new Error('bad shape');
    return migrate(d);
  }catch(e){
    // Rohdaten retten, Speichern blockieren bis der Nutzer entscheidet
    try{localStorage.setItem(KEY+'_corrupt_'+Date.now(),raw);}catch(_){/* voll */}
    saveBlocked=true;
    return {_v:SCHEMA_V,_corrupt:true};
  }
}

/* ---- Migration v2/v3 (kein _v) -> v4 ---- */
function migrate(d){
  if(!d._v){
    delete d._rehaStage; delete d._theme; // entfernte Features
    Object.keys(d).forEach(k=>{ if(!isDay(k)&&!META_KEYS.includes(k))delete d[k]; });
    d._v=SCHEMA_V;
  }
  if(d._v>SCHEMA_V){ // Daten aus neuerer App-Version: nicht anfassen, nur lesen
    saveBlocked=true; d._tooNew=true;
  }
  return d;
}

/* ---- Speichern mit Fehler-Sichtbarkeit ---- */
function save(){
  if(saveBlocked)return false;
  // PERF-INSTRUMENTIERUNG (Audit 2026-07-15): save() läuft bei fast jeder Interaktion und wird
  // via flushAuto() SYNCHRON vor jedem Tabwechsel geflusht (s. showTab()). Voller DB-Stringify.
  var _P=(typeof window!=='undefined'&&window.ORVIA&&window.ORVIA.perf)||{now:function(){return Date.now();},mark:function(){}};
  var _t0=_P.now();
  // Leere Tages-Hüllen (nur durch Anschauen entstanden) nicht persistieren
  Object.keys(DB).forEach(k=>{if(isDay(k)){const e=DB[k];
    if(e&&typeof e==='object'&&Object.keys(e).every(x=>x==='date'))delete DB[k];}});
  try{
    var _tS=_P.now();
    var _json=JSON.stringify(DB);
    _P.mark('save(): JSON.stringify(DB) — full blob',_tS);
    var _tW=_P.now();
    localStorage.setItem(KEY,_json);
    _P.mark('save(): localStorage.setItem',_tW);
    if(saveFailed){saveFailed=false;if(typeof renderBanners==='function')renderBanners();}
    try{if(window.ORVIA_onSave)window.ORVIA_onSave();}catch(_){/* Cloud-Sync optional */}
    _P.mark('save(): TOTAL',_t0);
    return true;
  }catch(e){
    if(!saveFailed){saveFailed=true;if(typeof renderBanners==='function')renderBanners();}
    return false;
  }
}
function resolveCorrupt(){ // "Leer weiterstarten" — Rettungskopie bleibt in localStorage
  delete DB._corrupt; saveBlocked=false; save();
}

let DB=load();
function entry(date){if(!DB[date])DB[date]={date};return DB[date];}

/* ---- Editier-Schutz: nur HEUTE (lokale Zeit) ist frei bearbeitbar ----
   Vergangene Tage sind abgeschlossen; Änderungen nur über expliziten
   Korrektur-Modus (window._correctionMode). Zukunft bekommt keine Check-ins. */
function isDateEditable(date){return date===todayStr();}

/* ---- Validierungs-Helfer ---- */
function clamp(x,a,b){return Math.max(a,Math.min(b,x));}
function numBound(v,min,max){const n=+v;if(v===''||v==null||isNaN(n))return null;return clamp(n,min,max);}
function numIn(id,min,max){const e=document.getElementById(id);if(!e)return null;
  /* v8-544: Unklares oder Unmögliches wird nicht gekappt und nicht gelöscht. Bis zur Korrektur gilt der zuletzt gespeicherte Wert (defaultValue). */
  if((e.validity&&e.validity.badInput)||(e.value!==''&&(function(w){return !isFinite(w)||w<min||w>max;})(ORVIA.zahl.streng(e.value)))){const alt=ORVIA.zahl.streng(e.defaultValue);return isFinite(alt)?numBound(alt,min,max):null;}
  if(e.value==='')return null;return numBound(ORVIA.zahl.streng(e.value),min,max);}
// Feld-Grenzen (eine Stelle, nachvollziehbar)
const LIM={rhr:[25,120],bb:[0,100],weight:[30,200],hrvMs:[10,250],prot:[0,400],hydL:[0,12],
  runKm:[0.1,200],runMin:[1,900],hr:[40,230],elev:[0,5000],radKm:[0.1,500],radMin:[1,1200],
  swimM:[10,10000],swimMin:[1,300],gymMin:[1,300],sets:[1,100],mobMin:[1,180],reps:[1,500]};

/* ---- HTML-/JS-Escaping ----
   esc(): für HTML-Text/Attribute. jsArg(): zusätzlich für String-Argumente
   in inline-onclick (Backslash-Escapes überleben das HTML-Decoding). */
function esc(s){return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function jsArg(s){return esc(String(s??'').replace(/\\/g,'\\\\').replace(/'/g,"\\'"));}

/* ---- Backup-Export ---- */
function markBackup(){DB._lastBackup=Date.now();save();if(typeof renderMehr==='function'&&!document.getElementById('tab-mehr').classList.contains('hide'))renderMehr();}
function exportData(){
  const blob=new Blob([JSON.stringify(DB,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download='orvia-export-'+todayStr()+'.json';a.click();URL.revokeObjectURL(url);
  toast('Backup gespeichert ✓');markBackup();
}
function copyData(){
  const txt=JSON.stringify(DB,null,2);
  navigator.clipboard.writeText(txt).then(()=>toast('Daten kopiert ✓')).catch(()=>{
    const ta=document.createElement('textarea');ta.value=txt;document.body.appendChild(ta);
    ta.select();document.execCommand('copy');ta.remove();toast('Daten kopiert ✓');});
  markBackup();
}

/* ---- Import: Tag-weiser Deep-Merge, neuere ts gewinnt ---- */
function mergeDay(local,inc){
  if(!local)return inc;
  const out=Object.assign({},local);
  ['morning','eve'].forEach(sec=>{
    if(inc[sec]&&typeof inc[sec]==='object')
      out[sec]=(!local[sec]||((inc[sec].ts||0)>=(local[sec].ts||0)))?inc[sec]:local[sec];
  });
  if(inc.sessions&&typeof inc.sessions==='object'){
    out.sessions=Object.assign({},local.sessions||{});
    Object.keys(inc.sessions).forEach(t=>{if(t!=='_ts')out.sessions[t]=inc.sessions[t];});
    out.sessions._ts=Math.max(local.sessions?._ts||0,inc.sessions._ts||0)||Date.now();
  }
  if(inc.routines)out.routines=Object.assign({},local.routines||{},inc.routines);
  if(Array.isArray(inc.subs))out.subs=[...new Set([...(local.subs||[]),...inc.subs])];
  if(inc.hsr&&!out.hsr)out.hsr=inc.hsr; // Altdaten erhalten
  if((local.nahrung||inc.nahrung)&&window.ORVIA&&ORVIA.ernaehrung){if(out.eve)out.eve=Object.assign({},out.eve);ORVIA.ernaehrung.mische(local,inc,out);} // einzelne Mengen beider Seiten behalten
  return out;
}
function importData(ev){
  const f=ev.target.files[0];if(!f)return;
  const r=new FileReader();
  r.onload=()=>{
    let d;
    try{d=JSON.parse(r.result);}catch(e){toast('Import fehlgeschlagen. Die Datei ist beschädigt oder keine ORVIA-Sicherung.');return;}
    if(typeof d!=='object'||d===null||Array.isArray(d)){toast('Import abgelehnt: falsches Format');return;}
    if(d._v&&d._v>SCHEMA_V){toast('Backup stammt aus neuerer App-Version');return;}
    d=migrate(d);
    // Sicherungskopie der aktuellen DB VOR dem Merge
    try{localStorage.setItem(KEY+'_preimport',JSON.stringify(DB));}catch(_){/* best effort */}
    let merged=0,added=0;
    Object.keys(d).forEach(k=>{
      if(isDay(k)){ if(DB[k]){DB[k]=mergeDay(DB[k],d[k]);merged++;} else {DB[k]=d[k];added++;} }
    });
    if(Array.isArray(d._stack)){
      const st=DB._stack||[];
      d._stack.forEach(x=>{if(x&&x.name&&!st.find(y=>y.name===x.name&&y.timing===x.timing))st.push(x);});
      DB._stack=st;
    }
    if(d._hmTargetMin&&!DB._hmTargetMin)DB._hmTargetMin=d._hmTargetMin;
    if(DB._corrupt){delete DB._corrupt;saveBlocked=false;} // Import löst den Korrupt-Zustand
    save();renderDay();
    toast(added+' Tage neu, '+merged+' zusammengeführt ✓');
  };
  r.readAsText(f);ev.target.value='';
}

/* ---- Sportart-Erkennung (Strava/Garmin/GPX-Typen → ORVIA-Typ) ---- */
const ACTIVITY_TYPE_MAP={run:'Laufen',laufen:'Laufen',trailrun:'Laufen',treadmill:'Laufen',virtualrun:'Laufen',
  ride:'Rad',rad:'Rad',cycling:'Rad',virtualride:'Rad',ebikeride:'Rad',mountainbikeride:'Rad',gravelride:'Rad',
  swim:'Schwimmen',swimming:'Schwimmen',schwimmen:'Schwimmen',openwaterswim:'Schwimmen',lapswimming:'Schwimmen',
  gym:'Gym',weighttraining:'Gym',workout:'Gym',crossfit:'Gym',strengthtraining:'Gym',krafttraining:'Gym',
  yoga:'Mobilität',mobilitaet:'Mobilität','mobilität':'Mobilität',stretching:'Mobilität',pilates:'Mobilität'};
function mapActivityType(raw){return ACTIVITY_TYPE_MAP[String(raw||'').toLowerCase().replace(/[\s_-]/g,'')]||null;}
/* Dauer robust normalisieren → Minuten. Akzeptiert dur (min), moving_time/elapsed_time/seconds (sec). */
function normDurMin(a){
  if(a.dur!=null&&!isNaN(a.dur))return +a.dur;
  var sec=a.moving_time!=null?a.moving_time:(a.elapsed_time!=null?a.elapsed_time:(a.seconds!=null?a.seconds:null));
  if(sec!=null&&!isNaN(sec))return +sec/60;
  return null;
}
/* Distanz robust → km (akzeptiert dist km ODER distance/distance_m in Metern). */
function normDistKm(a,typ){
  if(a.dist!=null&&!isNaN(a.dist))return typ==='Schwimmen'?+a.dist:+a.dist; // Schwimmen: dist bereits in m laut Schema
  var m=a.distance_m!=null?a.distance_m:(a.distance!=null?a.distance:null);
  if(m!=null&&!isNaN(m))return typ==='Schwimmen'?+m:(+m/1000);
  return null;
}
/* Route aus diversen Feldern (Strava summary_polyline / map.summary_polyline / route-Array). */
function extractRoute(a){
  if(Array.isArray(a.route)&&a.route.length>1)return a.route;
  var poly=a.polyline||a.summary_polyline||(a.map&&(a.map.summary_polyline||a.map.polyline));
  return poly?String(poly):null; // als encoded String speichern; Decoder läuft bei Anzeige
}
/* Dedupe: gleiche Aktivität (Datum+Typ+Distanz±0,1+Dauer±1) bereits vorhanden? */
function isDuplicateSession(existing,dist,dur){
  if(!existing)return false;
  var dOk=(dist==null&&existing.dist==null)||(dist!=null&&existing.dist!=null&&Math.abs(existing.dist-dist)<=0.1);
  var tOk=(dur==null&&existing.dur==null)||(dur!=null&&existing.dur!=null&&Math.abs(existing.dur-Math.round(dur))<=1);
  return dOk&&tOk;
}
/* ---- Strava-/Garmin-/Claude-Aktivitäten-Import (validiert, Routen, Dedupe) ---- */
function importSessions(){
  let arr;
  try{arr=JSON.parse(v('pasteBox'));if(!Array.isArray(arr))throw 0;}catch(e){toast('Ungültiges JSON');return;}
  const res=importActivityArray(arr);
  const pb=document.getElementById('pasteBox');if(pb&&res.imported)pb.value='';
  reportImport(res);
}
/* Zentrale Import-Routine — von Paste UND GPX/TCX-Upload genutzt. Gibt Statistik zurück. */
function importActivityArray(arr){
  const today=todayStr();
  let imported=0,dup=0,invalid=0,withRoute=0;const sports={};
  (arr||[]).forEach(a=>{
    if(!a||!a.date||!isDay(a.date)||a.date>today){invalid++;return;}
    const t=mapActivityType(a.type);
    if(!t){invalid++;return;}
    const dLim={Laufen:LIM.runKm,Rad:LIM.radKm,Schwimmen:LIM.swimM}[t]||[0.1,500];
    const tLim={Laufen:LIM.runMin,Rad:LIM.radMin,Schwimmen:LIM.swimMin,Gym:LIM.gymMin,'Mobilität':LIM.mobMin}[t]||[1,600];
    const dist=numBound(normDistKm(a,t),dLim[0],dLim[1]);
    const durRaw=normDurMin(a);
    const dur=numBound(durRaw,tLim[0],tLim[1]);
    const hr=numBound(a.hr,LIM.hr[0],LIM.hr[1]);
    const e=entry(a.date);e.sessions=e.sessions||{};
    const incRoute=extractRoute(a);
    // Dedupe gegen vorhandene Einheit gleichen Typs
    if(isDuplicateSession(e.sessions[t],dist,dur)){
      // Sonderfall: Duplikat, aber Import bringt eine Route, der vorhandene Eintrag hat keine →
      // Route nachtragen statt verwerfen (sonst bliebe die Karte für Altimporte für immer leer).
      const ex=e.sessions[t];
      if(incRoute&&!ex.route&&!ex.polyline){
        if(Array.isArray(incRoute))ex.route=incRoute; else ex.polyline=incRoute;
        e.sessions._ts=Date.now();withRoute++;imported++;sports[t]=(sports[t]||0)+1;
      } else { dup++; }
      return;
    }
    const s=Object.assign({},e.sessions[t]||{});
    if(dist!=null)s.dist=dist; if(dur!=null)s.dur=Math.round(dur); if(hr!=null)s.hr=Math.round(hr);
    if(a.elev!=null){const el=numBound(a.elev,0,LIM.elev[1]);if(el!=null)s.elev=el;}
    if(a.long!=null){const lg=numBound(a.long,1,LIM.swimM[1]);if(lg!=null)s.long=lg;}
    if(a.sub)s.sub=String(a.sub);
    const rt=extractRoute(a);
    if(rt){ if(Array.isArray(rt))s.route=rt; else s.polyline=rt; withRoute++; }
    if(a.indoor||a.trainer||/treadmill/i.test(String(a.type||'')))s.indoor=true;
    s.rpe=s.rpe??(numBound(a.rpe,1,10)??5);s.perf=s.perf??6;s.note=s.note||String(a.note||'Strava-Import');
    e.sessions[t]=s;e.sessions._ts=Date.now();
    imported++;sports[t]=(sports[t]||0)+1;
  });
  if(imported)save();
  return {imported,dup,invalid,withRoute,sports};
}
function reportImport(res){
  if(typeof renderDay==='function')renderDay();
  if(typeof renderAkt==='function')renderAkt();
  if(!res.imported&&!res.dup){toast(res.invalid?'Alle '+res.invalid+' Einträge ungültig (Datum/Typ prüfen)':'Keine gültigen Aktivitäten gefunden');return;}
  const sportsTxt=Object.keys(res.sports).map(k=>k+' '+res.sports[k]).join(', ');
  toast(res.imported+' importiert'+(res.withRoute?' ('+res.withRoute+' mit Strecke)':'')+(res.dup?', '+res.dup+' Duplikat(e) übersprungen':'')+(res.invalid?', '+res.invalid+' ungültig':'')+(sportsTxt?' · '+sportsTxt:'')+' ✓');
}

/* ---- CSV-Export ---- */
function exportCSV(){
  const days=Object.keys(DB).filter(isDay).sort();
  const rows=[['Datum','Schlaf_h','SchlafQualitaet','Ruhepuls','BodyBattery','HRV','HRV_ms','Stress','Gewicht_kg',
    'Knie_morgen','Befinden','KraftBeine','SprunggelenkLinks','DOMS','Readiness',
    'Lauf_km','Lauf_min','Lauf_HR','Lauf_Hm','Lauf_HFmin','Lauf_HFmax','Rad_km','Rad_min',
    'Schwimmen_m','Schwimmen_min','Schwimmen_LaengsteM','Gym_min','Mobilitaet_min',
    'Protein_g','Hydration_L','Tagesenergie','Stimmung','Knie_abend','SpanishSquats_Reps','Notiz']];
  days.forEach(k=>{
    const e=DB[k];const m=e.morning||{};const ev2=e.eve||{};const s=e.sessions||{};const r=e.routines||{};
    const L=s.Laufen||{},R=s.Rad||{},SW=s.Schwimmen||{},G=s.Gym||{},MO=s['Mobilität']||{};
    rows.push([k,m.sleepMin!=null?(m.sleepMin/60).toFixed(2):'',m.sleepQ??'',m.rhr??'',m.bb??'',m.hrv??'',m.hrvMs??'',m.stress??'',m.weight??'',
      m.knee??'',m.feel??'',m.legs??'',m.ankle??'',m.doms??'',readinessFor(k).score,
      L.dist??'',L.dur??'',L.hr??'',L.elev??'',L.hrmin??'',L.hrmax??'',R.dist??'',R.dur??'',
      SW.dist??'',SW.dur??'',SW.long??'',G.dur??'',MO.dur??'',
      ev2.prot??'',ev2.hydL??'',ev2.energy??'',ev2.mood??'',ev2.knee??'',r.ssReps??'',String(ev2.note||'').replace(/[;\n]/g,',')]);
  });
  const csv=rows.map(r2=>r2.join(';')).join('\n');
  const blob=new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download='orvia-export-'+todayStr()+'.csv';a.click();URL.revokeObjectURL(url);
  toast('CSV exportiert ✓');
}

/* ============================================================
   Phase 6.5 ② (2026-08-05) · Vollständiger Cloud-Export — Art.-20-Datenportabilität.
   exportData() oben exportiert NUR den lokalen DB-Blob; dieser Export liest ALLE
   nutzerbezogenen Cloud-Tabellen (RLS begrenzt serverseitig auf eigene Zeilen)
   und lädt EIN maschinenlesbares JSON herunter. Ehrlichkeit vor Vollständigkeit:
   - jede Tabelle wird einzeln geholt; Fehler werden PRO TABELLE protokolliert,
     nie verschluckt (ein Fehler bricht nicht den Gesamtexport ab);
   - provider_credentials ist bewust NICHT enthalten (service_role-only, Client
     hat und soll keinen Lesezugriff haben) — im Manifest dokumentiert;
   - Avatar (Storage) wird als Verweis dokumentiert, nicht binär eingebettet;
   - Paging à 1000 Zeilen (Supabase-Limit) — große Serien vollständig.
   Tabellenliste = SSOT-Abgleich mit Migrationen 0002–0030 (nur nutzerbezogene
   Tabellen; globale Referenztabellen wie exercises/sports/equipment gehören
   nicht zu den personenbezogenen Daten des Nutzers). ============================================================ */
var ORVIA_CLOUD_EXPORT_TABLES=[
  'user_profiles','app_state','daily_checkins','user_sports','weekly_availability',
  'user_goals','user_constraints','fixed_schedule_items','activities',
  'workout_sessions','workout_exercises','workout_sets',
  'workout_templates','workout_template_days','workout_template_exercises',
  'user_training_plans','training_plan_days','training_plan_exercises',
  'readiness_scores','readiness_components','readiness_baselines',
  'training_load_daily','data_providers','connected_devices','device_capabilities',
  'user_metrics','user_metric_series','profile_metric_settings',
  /* v8-463: personenbezogene Tabellen, die im Export fehlten */
  'profiles','user_feature_flags','engine_decision_log','goal_shadow_log','onboarding_step_log','strength_workout_exports',
  'daily_energy_expenditure','metric_anomalies','user_week_plans','orvia_migrations',
  /* v8-474: Bestzeiten-Register (0051) fehlte */
  'performance_ledger_entries','performance_record_events','performance_milestones','performance_ledger_log','performance_ledger_dirty',
  /* v8-485: Gedaechtnis der Vorhersagen (0055) */
  'evidence_entries','evidence_states','evidence_resets'
];
async function exportCloudData(){
  var sb=(window.ORVIA&&ORVIA.sb)||null;
  if(!sb||!sb.from){if(typeof toast==='function')toast('Cloud-Export braucht eine aktive Anmeldung');return null;}
  /* v8-463: Ein Konto mit Rolle „owner" darf per RLS (owner_all) die Zeilen ALLER Nutzer lesen —
     ohne eigenen Filter enthielt sein Export fremde Gesundheitsdaten. Deshalb immer auf das
     eigene Konto eingrenzen; die beiden Vorlagentabellen haben keine Nutzerspalte. */
  var uid=ORVIA.user&&ORVIA.user.id;
  if(!uid){if(typeof toast==='function')toast('Cloud-Export braucht eine aktive Anmeldung');return null;}
  var NO_USER_COL={workout_template_days:1,workout_template_exercises:1};
  var out={_manifest:{exportedAt:new Date().toISOString(),format:'orvia-cloud-export-v1',
    tables:ORVIA_CLOUD_EXPORT_TABLES.length+1,
    filtered:[{table:'exercises',filter:'is_system=false',reason:'nur nutzerdefinierte Übungen — Systemübungen sind keine personenbezogenen Daten'}],
    excluded:[{table:'provider_credentials',reason:'service_role_only — Zugangsdaten sind clientseitig nicht lesbar (und gehören nicht in einen Datei-Export)'}],
    storage:[{bucket:'avatars',path:'{userId}/profile.jpg',note:'Profilbild liegt im privaten Storage-Bucket; Download über die App (Profilfoto) möglich, nicht binär in diesem JSON.'}],
    errors:[]},tables:{}};
  var PAGE=1000;
  /* Mischtabellen: exercises enthaelt System- UND Nutzerübungen (nullable user_id,
     Fund 2026-08-05) — exportiert werden NUR die eigenen (is_system=false); die
     globalen Systemübungen sind keine personenbezogenen Daten. */
  var FILTERED={exercises:function(q){return q.eq('is_system',false);}};
  var ALL=ORVIA_CLOUD_EXPORT_TABLES.concat(Object.keys(FILTERED));
  for(var i=0;i<ALL.length;i++){
    var t=ALL[i];
    try{
      /* v8-481: ohne feste Reihenfolge kann das Blaettern ab 1000 Zeilen Zeilen doppelt liefern oder auslassen. Deshalb nach id
         sortieren (Tabellen ohne id: wie bisher) und am Ende gegen die Zeilenzahl des Servers pruefen. */
      var rows=[],from=0,byId=true,total=null;
      for(;;){
        var q=sb.from(t).select('*',from===0?{count:'exact'}:undefined);
        if(!NO_USER_COL[t])q=q.eq('user_id',uid);
        if(FILTERED[t])q=FILTERED[t](q);
        if(byId&&q.order)q=q.order('id');
        var r=await q.range(from,from+PAGE-1);
        if(r.error&&byId&&from===0){byId=false;continue;}
        if(from===0&&r.count!=null)total=r.count;
        if(r.error)throw new Error(r.error.message||'query_error');
        rows=rows.concat(r.data||[]);
        if(!r.data||r.data.length<PAGE)break;
        from+=PAGE;
        if(from>200000)throw new Error('paging_abort_200k');   // Schutz vor Endlosschleife
      }
      var uniq={};rows.forEach(function(x){uniq[x&&x.id!=null?'i'+x.id:JSON.stringify(x)]=1;});
      if(total!=null&&Object.keys(uniq).length<total)out._manifest.errors.push({table:t,error:'unvollstaendig: '+Object.keys(uniq).length+' von '+total});
      out.tables[t]=rows;
    }catch(e){
      out.tables[t]=null;
      /* v8-485: Tabelle auf diesem Server noch nicht eingerichtet (Migration steht aus) — kein Fehler, aber ausgewiesen */
      if(/schema cache|relation .* does not exist/i.test(String((e&&e.message)||e))){(out._manifest.notInstalled=out._manifest.notInstalled||[]).push(t);continue;}
      out._manifest.errors.push({table:t,error:String((e&&e.message)||e)});
    }
  }
  /* v8-474: was nur auf diesem Geraet liegt (Protokoll, Schwellenpuls, Tagesfassungen), ohne Anmeldedaten */
  try{if(typeof testBackupData==='function')out.device=testBackupData();}catch(_d){out._manifest.errors.push({table:'device',error:String(_d)});}
  /* v8-485: Aufzeichnung der Vorhersagen, solange der Server dafuer noch keinen Platz hat */
  try{if((out._manifest.notInstalled||[]).indexOf('evidence_entries')>=0&&ORVIA.evidenceLog){await ORVIA.evidenceStore.open();out.evidence=ORVIA.evidenceLog.exportAll();}}catch(_e){out._manifest.errors.push({table:'evidence',error:String(_e)});}
  var blob=new Blob([JSON.stringify(out,null,2)],{type:'application/json'});
  var url=URL.createObjectURL(blob);var a=document.createElement('a');
  a.href=url;a.download='orvia-cloud-export-'+todayStr()+'.json';a.click();URL.revokeObjectURL(url);
  if(typeof toast==='function')toast(out._manifest.errors.length
    ?('Cloud-Export mit '+out._manifest.errors.length+' Tabellenfehlern — siehe _manifest.errors')
    :'Cloud-Export gespeichert ✓ ('+ORVIA_CLOUD_EXPORT_TABLES.length+' Tabellen)');
  return out;
}
