import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {airports,loadGround} from './load.js'
import {game} from '../src/spiel.js'
import {controls} from '../src/cockpit.js'
import {suggest} from '../src/flug.js'
import {plan,controller,CREW} from '../src/sprache.js'
import {LESSONS} from '../src/schule.js'
const {ground}=await loadGround()
const wind={dir:260,kt:7},ap=id=>airports.find(x=>x.id===id)
function line(){
 const from=suggest(ap('EDDM'),'dep',wind),to=suggest(ap('LOWS'),'arr',wind)
 const g=game({id:'frei',title:'x',from:'EDDM/'+from.name,to:'LOWS/'+to.name,at:{type:'runway',flaps:1},hour:12,day:100,free:true,help:{},w:{...LESSONS[0].w,wind},steps:[],flight:{start:'stand',seed:3,radio:true,traffic:true,load:{pax:140,cargo:1200,fuel:6000}}},airports,ground)
 return hands(g)
}
const hands=g=>{g.K=controls(g.P,g.A,g.S,{nd:{},mcduKey(){},pages:[]},g.C);g.K.look={};g.K.go=()=>{};return g}
const run=(g,s)=>{for(let i=0;i<s*30;i++)g.tick()}
const voiced=g=>{for(const m of g.talk.rad.log){const r=controller(m.who);assert.ok(plan(r,m.t)||r==='turm'&&plan('radar',m.t)||r==='radar'&&plan('turm',m.t),r+' ohne Stimme: '+m.t)}}
const choose=(g,menu,k)=>{g.talk.close();g.talk.open(menu);const i=g.talk.view().items.findIndex(x=>x.k.startsWith(k));assert.ok(i>=0,k);g.talk.pick(i)}
test('Jeden Eintrag beim Lotsen und in der Kabine gibt es mit Stimme und Antwort',()=>{
 for(const menu of ['funk','kabine']){
  const n=(()=>{const g=line();g.talk.open(menu);return g.talk.view().items.length})();assert.ok(n>=4)
  for(let i=0;i<n;i++){const g=line();run(g,1);g.talk.open(menu);if(g.talk.view().items[i].menu)continue;const b=g.talk.rad.n;g.talk.pick(i);run(g,8);assert.ok(g.talk.rad.n>=b+2,menu+i);voiced(g);structuredClone(g.flags)}
 }
})
test('Auch in Übungsstunden kann man rufen',()=>{
 for(const t of LESSONS.slice(0,3)){const g=game(t,airports,ground);hands(g);choose(g,'funk','Wetter');run(g,6);assert.equal(g.talk.rad.log.length,2);voiced(g)}
})
test('Die Kabine ruft an, bringt Kaffee und räumt wieder ab',()=>{
 const g=line();let t=0;while(g.talk.view()?.id!=='ring'&&t++<120)run(g,1)
 assert.equal(g.talk.state.ring.id,'kaffee');g.talk.pick(0);run(g,45)
 assert.equal(g.talk.tray.drink,'kaffee');for(let i=0;i<4;i++)assert.ok(g.talk.eat('drink'));assert.ok(!g.talk.eat('drink'))
 run(g,30);assert.equal(g.talk.tray.drink,null);voiced(g);structuredClone(g.flags)
})
test('Essen: bestellen, servieren, aufessen',()=>{
 const g=line();choose(g,'essen','Käse');run(g,85);assert.equal(g.talk.tray.food,'spatz');voiced(g)
 g.M.phase='push';run(g,2);assert.equal(g.talk.tray.food,null,'beim Rollen ist der Tisch leer');g.talk.state.ring=null;choose(g,'kabine','Kaffee');run(g,4);assert.equal(g.talk.rad.last.t,CREW.nein)
})
test('Alle Anrufe sind vertont und jede Antwort klappt',()=>{
 for(const id of Object.keys(line().talk.CALLS))for(let i=0;i<3;i++){
  const g=line();g.P.alt=30000;if(id==='verkehr')g.talk.CALLS[id].say=()=>'Verkehr links von Ihnen, acht Kilometer, etwas höher.'
  g.talk.ring(id);if(i>=g.talk.view().items.length)break;g.talk.pick(i);run(g,5);voiced(g);structuredClone(g.flags)
 }
})
