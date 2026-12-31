import test from 'node:test'
import assert from 'node:assert/strict'
import {airports,loadGround} from './load.js'
import {weights,fuelPlan,takeoff,flexLever,bestRunway,LIMIT} from '../src/beladung.js'
import {buildPlane} from '../src/plane.js'
import {buildWind,CALM} from '../src/air.js'
import {runway,ends} from '../src/nav.js'
const {ground}=await loadGround(),ap=id=>airports.find(a=>a.id===id)
test('Gewichte und Grenzen',()=>{
 const q=weights({pax:150,cargo:1500,fuel:6000});assert.equal(q.zfw,44300+150*97+1500);assert.equal(q.no.length,0)
 assert.ok(weights({pax:180,cargo:9000,fuel:18600}).no.length)
 assert.ok(fuelPlan(400e3,60000).min>fuelPlan(200e3,60000).min)
})
test('Startstrecke und Geschwindigkeiten passen zum Flugmodell, auch mit FLEX',()=>{
 const r=runway(ap('EDDM'),'26L')
 for(const [mass,conf] of [[50000,1],[62000,1],[62000,2],[76000,1],[76000,3]]){
  const t=takeoff({mass,rwy:r,conf}),env={ground,weather:CALM};env.wind=buildWind(CALM,env).at
  const P=buildPlane(env);P.load=mass-44300-6000;P.place({x:r.x,z:r.z,hdg:r.brg,alt:null,gear:1,flaps:conf,fuel:6000});P.parking=false
  P.tos={v1:t.v1,vr:t.vr,v2:t.v2};if(t.flex)P.flex=flexLever(t.flex);P.lever.fill(t.flex?.94:1)
  let up=null
  for(let i=0;i<30*90&&up==null;i++){P.stick.y=P.ias>t.vr?Math.max(-.5,Math.min(.6,(13-P.pitch)*.12)):0;P.step(1/30);if(P.ra>35)up=Math.hypot(P.pos[0]-r.x,P.pos[2]-r.z)}
  assert.ok(!P.strike);assert.ok(up<t.need,`${mass} conf ${conf}: ${Math.round(up)} m, geplant ${t.need}`);assert.ok(up>t.need*.55)
  assert.ok(P.ias>t.v2-6,'schnell genug nach dem Abheben')
 }
})
test('Schwer auf kurzer Bahn: kein FLEX, nass: voller Schub',()=>{
 const r=runway(ap('LOWI'),'26');assert.equal(takeoff({mass:76000,rwy:r}).flex,null)
 assert.equal(takeoff({mass:60000,rwy:runway(ap('EDDM'),'26L'),wet:true}).flex,null);assert.equal(LIMIT.mtow,79000)
})
test('Die Bahn wird nach dem Wind gewählt',()=>{
 const l=['26L','08R'].map(n=>runway(ap('EDDM'),n))
 assert.equal(bestRunway(l,{dir:265,kt:15}).name,'26L');assert.equal(bestRunway(l,{dir:85,kt:15}).name,'08R');assert.equal(ends(ap('EDDM')).length,4)
})
