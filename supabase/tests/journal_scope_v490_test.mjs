import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=n=>readFileSync(new URL('../../app/js/'+n+'.js',import.meta.url),'utf8');
const db=new Map(), timers=[], opened=[], saved=[], syncs=[];
const O={user:{id:'A'},planJournal:{next:(_,x)=>({added:true,log:[x]})},evidenceStore:{
 open:async()=>{opened.push(O.user.id);return true},
 append:x=>saved.push(...x.entries.map(()=>O.user.id)),
 status:()=>({phase:'idle'}),sync:()=>syncs.push(O.user.id)
}};
const ctx=vm.createContext({window:{ORVIA:O},O,ORVIA:O,localStorage:{getItem:k=>db.get(k)||null,setItem:(k,v)=>db.set(k,v)},setTimeout:f=>timers.push(f),clearLocalUserData:()=>{}});
function part(f,a,b){const s=read(f),i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);vm.runInContext(s.slice(i,j),ctx)}
part('sync','var journalScope = null;', 'window.orviaClearLocal =');
part('ui','var PLAN_JOURNAL_KEY=', 'function _buildNo()');
vm.runInContext(read('evidence-log'),ctx);
const e={kind:'plan',t:'2026-09-25T01:00:00Z',week:'2026-09-21'};
ctx._journalAdd(e);await Promise.resolve();assert.deepEqual(saved,['A']);
O.evidenceLog.tick();O.evidenceLog.note(e);
O.user={id:'B'};
ctx._journalAdd(e);O.evidenceLog.note(e);timers.shift()();await Promise.resolve();
assert.deepEqual(saved,['A']);assert.equal(opened.length,2);
assert.equal(db.has('orvia_plan_journal_v1_B'),false);
ctx.applyUserScope('B');ctx._journalAdd(e);await Promise.resolve();
assert.deepEqual(saved,['A','B']);
O.evidenceLog.tick();timers.shift()();ctx.applyUserScope('A');ctx.applyUserScope('B');
await Promise.resolve();
assert.deepEqual(syncs,[]);db.set('orvia_data_owner','A');O.evidenceLog.note(e);await Promise.resolve();assert.deepEqual(saved,['A','B']);
console.log('Kontoprüfung bestanden: Journal, verzögerter Eintrag, Timer, neuer Datenkontext, widersprüchlicher Besitzer');
