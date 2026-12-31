import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {game} from '../src/spiel.js'
import {controls} from '../src/cockpit.js'
import {pilot} from '../src/wer.js'
import {local} from '../src/nav.js'
import {SCENES} from '../src/schule.js'
const {ground}=await loadGround(),s3=SCENES.find(s=>s.id==='s3')
const make=(at,x={})=>{const g=game({...s3,app:false,steps:[],free:true,events:null,at:{...s3.at,...at},...x},airports,ground);g.K=controls(g.P,g.A,g.S,{nd:{},mcduKey(){},pages:[]},g.C);g.K.look={};g.K.go=()=>{};return g}
// Ein Neuling, der nur das Feld oben liest: kurz drücken, loslassen, schauen
function reader(g){let t='',at=0;return ()=>{
 const {P,A}=g,w=pilot(g);P.easy=true;P.stick.x=P.stick.y=0;if(w.t!==t){t=w.t;at=g.t}
 if(g.t-at<1)return w
 if(w.now&&w.b){w.act?w.act():g.K.act('ap1');at=g.t}
 if(/Schub auf 0/.test(t))P.lever.fill(0);if(/Umkehrschub|weiter bremsen/.test(t))P.lever.fill(-.8);else if(P.lever[0]<0&&P.gs<75)P.lever.fill(0);if(/bremsen/.test(t))P.brakes.fill(.5)
 const tap=(g.t-at)%2.2<.9
 if(!A.ap&&P.air){P.stick.x=Math.max(-1,Math.min(1,-P.roll*.05));if(tap&&/►/.test(t))P.stick.x=.35;if(tap&&/◄/.test(t))P.stick.x=-.35;if(tap&&/▲/.test(t))P.stick.y=.22;if(tap&&/▼/.test(t))P.stick.y=-.22;if(/Nase leicht heben/.test(t))P.stick.y=.3}
 return w}}
test('Wer nur die Anweisungen liest, landet von Hand auf der Bahn',()=>{
 for(const off of [-250,-80,0,120,250]){
  const g=make({d:6,off,alt:undefined,flaps:4,gear:1,ias:140}),{P,A}=g,read=reader(g),seen=new Set();A.apOff()
  for(let i=0;i<30*260&&!(P.touch&&P.gs<31)&&!g.result&&!P.dead;i++)g.tick(()=>seen.add(read().t))
  const l=P.touch&&local(g.to,P.touch.x,P.touch.z);assert.ok(l,'nicht gelandet, Versatz '+off+' '+[...seen]);assert.ok(l.along>0&&l.along<1200&&Math.abs(l.right)<g.to.w/2,off+': '+l.along+' '+l.right);assert.ok(P.touch.vs>-1000);if(process.env.LOG)console.log(off,Math.round(l.along),Math.round(l.right),Math.round(P.touch.vs))
  assert.ok(seen.has('JETZT Umkehrschub')&&seen.has('JETZT bremsen'))
 }
})
test('Zu hoch über der Bahn: Es kommt eine klare Anweisung und ein Knopf, der zurückführt',()=>{
 const g=make({d:1.5,alt:3400,flaps:3,gear:1,ias:150}),{P,A}=g;A.apOff();let w;for(let i=0;i<30*60&&!/durchstarten|neu anfliegen/.test((w=pilot(g)).t);i++)g.tick()
 assert.ok(P.ra>1000&&g.A.dev.d>0,'zu spät gemeldet')
 assert.ok(w.now&&w.b&&w.act,w.t);w.act();for(let i=0;i<30*90;i++)g.tick()
 assert.ok(A.ap&&A.lat==='NAV'&&P.vs>-500&&P.ra>1200,A.lat+' '+P.ra);assert.ok(!/durchstarten|neu anfliegen/.test(pilot(g).t),'keine Endlosschleife')
})
test('Schub nach dem Aufsetzen vergessen: Anweisung kommt, der Copilot hilft nach',()=>{
 const g=make({d:3,alt:undefined,flaps:4,gear:1,ias:140}),{P,A}=g;A.apOn();A.appr();let asked=0
 for(let i=0;i<30*140&&!(P.touch&&P.time-P.touch.t>6);i++){g.tick();if(P.touch&&/Schub auf 0/.test(pilot(g).t))asked=1}
 assert.ok(P.touch&&asked);assert.ok(P.lever[0]<.05)
})
