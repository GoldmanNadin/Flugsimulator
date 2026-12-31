import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {network,stands,pickStand,taxiOut,taxiIn,pushPlan,pushPose,pushLen,steerAlong,locate,surface,onRunway,fits,pushFree,noHouse} from '../src/boden.js'
import {runway,ends} from '../src/nav.js'
import {buildPlane} from '../src/plane.js'
import {buildWind,CALM} from '../src/air.js'
import {RAD,diff} from '../src/math.js'
const {ground}=await loadGround()
test('Jede Bahn ist von der Parkposition erreichbar, auch zurück',()=>{
 for(const ap of airports){
  assert.ok(stands(ap).length>0,ap.id);assert.ok(network(ap).size>100)
  for(const n of ends(ap)){
   const r=runway(ap,n),s=pickStand(ap,1),o=taxiOut(ap,s,r);assert.ok(o,ap.id+n)
   const h=o.pts.reduce((a,b)=>Math.abs(b.s-o.hold)<Math.abs(a.s-o.hold)?b:a);assert.ok(!onRunway(ap,h.x,h.z)||h.s>o.hold,ap.id+n+' Rollhalt')
   assert.ok(taxiIn(ap,r.x+Math.sin(r.brg*RAD)*1400,r.z-Math.cos(r.brg*RAD)*1400,r.brg,r,s),ap.id+n+' zurück')
  }
 }
})
test('Zurückschieben, rollen und auf der Bahn ausrichten',()=>{
 for(const [id,n] of [['LOWS','15'],['LOWI','26'],['EDNY','24']]){
  const ap=airports.find(a=>a.id===id),r=runway(ap,n),s=pickStand(ap,1),o=taxiOut(ap,s,r),q=pushPlan(s,o),e=pushPose(s,q,pushLen(q))
  const soft=surface(airports),env={ground,weather:CALM,soft};env.wind=buildWind(CALM,env).at
  const P=buildPlane(env),mem={};P.place({x:e.x,z:e.z,hdg:e.h,alt:null,gear:1});P.parking=false
  let k=0,grass=0,done=false
  for(let i=0;i<30*700&&!done;i++){const l=locate(o,P.pos[0],P.pos[2],k);k=Math.max(k,l.s);done=steerAlong(P,o,k,o.len-15,1/30,mem);P.step(1/30);grass+=soft(P.pos[0],P.pos[2])}
  assert.ok(done,id);assert.ok(Math.abs(diff(P.hdg,r.brg))<2,id);assert.equal(grass,0,id+' im Gras')
 }
})
test('Kein Flugzeug steht im Gebäude: Rumpf, Flügel und Schleppweg sind frei',()=>{
 for(const ap of airports){
  assert.ok(stands(ap).length,ap.id)
  for(const s of stands(ap))assert.ok(fits(ap,{x:s.pos[0],z:s.pos[1],h:s.h}),ap.id+' '+s.name)
  for(const n of ap.runways.flatMap(r=>r.n))assert.ok([...Array(12).keys()].some(i=>{const s=pickStand(ap,i),o=taxiOut(ap,s,runway(ap,n));return o&&pushFree(ap,s,o)}),ap.id+' '+n)
  const no=noHouse(ap),s=stands(ap)[0];assert.ok(no(...s.pos,5,5,0));assert.ok(!no(ap.x+9e5,ap.z,5,5,0))
 }
})
