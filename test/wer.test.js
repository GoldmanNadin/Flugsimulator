import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {game} from '../src/spiel.js'
import {controls} from '../src/cockpit.js'
import {pilot} from '../src/wer.js'
import {LESSONS,SCENES} from '../src/schule.js'
const {ground}=await loadGround()
const make=(id,x)=>{const t=[...LESSONS,...SCENES].find(l=>l.id===id),g=game({...t,...x},airports,ground);g.K=controls(g.P,g.A,g.S,{nd:{mode:'ARC',range:20},mcduKey(){},pages:['eng','fuel']},g.C);g.K.look={};g.K.go=()=>{};return g}
test('Anflug: Der Autopilot wird bei 500 Fuss abgegeben, danach zählt der Hinweis bis zum Abfangen',()=>{
 const g=make('s3',{steps:[],free:true,events:null}),{P,A}=g;A.apOn();A.appr();let at=0,flare=0
 for(let i=0;i<30*500&&!P.touch&&!P.dead;i++){g.tick();const w=pilot(g);assert.ok(w.t&&w.n)
  if(A.ap&&!w.now&&P.ra<2500)assert.match(w.n,/500 Fuss/)
  if(w.now&&A.ap){at=P.ra;g.K.act('ap1');assert.equal(A.ap,false);assert.equal(pilot(g).who,'du')}
  if(w.now&&/heben/.test(w.t))flare=P.ra}
 assert.ok(at>480&&at<=560,'Übernahme bei '+at);assert.ok(flare>0&&flare<55)
})
test('Im Nebel landet der Autopilot selbst',()=>{
 const g=make('s6');for(let i=0;i<30*400&&!g.P.touch;i++){g.tick();const w=pilot(g);assert.ok(!w.now||/Schub auf 0/.test(w.t),w.t);if(g.P.air&&g.A.ap&&g.P.ra<2000&&g.P.ra>40)assert.match(w.n,/Nicht ausschalten/)}
 assert.ok(g.P.touch)
})
test('Übungsschritte sagen genau dann an und aus, wenn der Schritt es will',()=>{
 const g=make('l5');for(let i=0;i<30;i++)g.tick();let w=pilot(g);assert.ok(w.now&&/einschalten/.test(w.t));g.K.act('ap1');assert.equal(pilot(g).who,'auto')
 assert.match(pilot(make('l2')).n,/von Hand/)
})
test('Jeder Knopf antwortet, auch wenn man ihn nicht braucht',()=>{
 const g=make('l6'),{A,K}=g;K.free=true;for(let i=0;i<30;i++)g.tick()
 for(const c of K.ctl.values()){if(c.id==='stick'||c.screen||/^k\d|key$/.test(c.id))continue;A.note=null;assert.equal(K.act(c.id),true,c.id);assert.ok(A.note?.t,c.id+' schweigt')}
})
